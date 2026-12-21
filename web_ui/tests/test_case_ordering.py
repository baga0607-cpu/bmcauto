import unittest
from unittest.mock import patch
import test_single_case_repository as fixtures
import app as api
import case_order as co
from models import TestCase, Task, TaskTestCase, CaseListOrder

class CaseOrderingTest(unittest.TestCase):
    setUp=fixtures.SingleCaseRepositoryTest.setUp

    def test_batch_activity_rows_keep_paths_operator_and_full_audit(self):
        for plan in (False,True):
            with self.subTest(plan=plan):
                base='/api/plans/a' if plan else '/api/repository'
                folder=self.request('POST',base+'/folders',{'name':'Target'},201)['id']
                ids=[self.repo_case(('Plan ' if plan else 'Repo ')+label) for label in ('A','B','C')]
                if plan:
                    ids=[self.import_case(i) for i in ids]
                root_name = 'Plan A' if plan else 'BMC'
                for target,anchor,kind,side,expected in [
                        (None if plan else 'repository-bmc-root',ids[0],'case','before',root_name),
                        (folder,None,None,None,root_name+'/Target')]:
                    data=dict(action='move',folder_id=target,case_ids=ids[1:],folder_ids=[])
                    if anchor:
                        data.update(relative_to=anchor,anchor_kind=kind,insertion=side)
                    result=self.client.post(base+('/items/move' if plan else '/batch'),json=data,
                                            environ_overrides={'REMOTE_USER':'QA'})
                    self.assertEqual(result.status_code,200,result.get_json())
                    entry=self.request('GET',base+'/history')[0]
                    self.assertTrue(entry['time'])
                    self.assertEqual(entry['operator'],'QA')
                    self.assertTrue(set(ids).issubset({r['identity'] for r in entry['changed_items']}))
                    for row in entry['changed_items']:
                        self.assertEqual(row['move']['source']['path'],root_name)
                        self.assertEqual(row['move']['destination']['path'],expected if row['identity'] in ids[1:] else root_name)
                        self.assertIsInstance(row['move']['destination']['position'],int)
                    if anchor:
                        self.assertTrue(any(not c.get('direct') for c in entry['changes']))

    def test_repository_case_move_history_uses_displayed_positions(self):
        root='repository-bmc-root'
        folder=self.folder('Target')
        first=self.repo_case('Case A')
        second=self.repo_case('Case B')
        history='/api/repository/history'
        self.request('POST','/api/repository/batch',dict(action='move',case_ids=[second],
            folder_id=root,anchor_kind='folder',relative_to=folder,insertion='before'))
        changes=self.request('GET',history)[0]['changes']
        self.assertEqual({c['item']:(c['before']['position'],c['after']['position']) for c in changes},
                         {second:(2,0),folder:(0,1),first:(1,2)})
        self.assertEqual([c['item'] for c in changes if c.get('direct')],[second])
        self.request('PUT','/api/repository/testcases/'+second+'/folder',dict(folder_id=folder))
        moved=next(c for c in self.request('GET',history)[0]['changes'] if c.get('direct'))
        self.assertEqual((moved['before']['folder'],moved['after']['folder']),('BMC','BMC/Target'))
        self.assertEqual((moved['before']['position'],moved['after']['position']),(0,0))

    def test_mixed_tree_order_survives_reload_and_resort(self):
        for plan in (False, True):
            with self.subTest(plan=plan):
                root=None if plan else 'repository-bmc-root'
                folder_url='/api/plans/a/folders' if plan else '/api/repository/folders'
                move_url='/api/plans/a/items/move' if plan else '/api/repository/batch'
                folder=self.request('POST',folder_url,{'name':'Target'},201)['id']
                other=self.request('POST',folder_url,{'name':'Other','parent_id':folder},201)['id']
                case=self.repo_case('Plan case' if plan else 'Repository case',None if plan else folder)
                if plan:
                    case=self.import_case(case,target_folder_id=folder)
                def read():
                    if plan:
                        projects=self.request('GET','/api/projects')['projects']
                        current=next(p for project in projects for p in project['plans'] if p['id']=='a')
                        return current['tree_order'].get('',[])
                    return next(f['child_order'] for f in self.request('GET',folder_url) if f['is_root'])
                def move(folders,cases,kind,anchor,side):
                    self.request('POST',move_url,dict(action='move',folder_id=root,folder_ids=folders,
                        case_ids=cases,anchor_kind=kind,relative_to=anchor,insertion=side))
                def check(expected):
                    self.assertEqual([key for key in read() if key in expected],expected)
                target='folder:'+folder
                child='folder:'+other
                move([], [case], 'folder',folder,'before')
                check([case,target])
                move([], [case], 'folder',folder,'after')
                check([target,case])
                move([other], [], 'case',case,'after')
                check([target,case,child])
                move([other], [], 'case',case,'before')
                check([target,child,case])
                self.request('POST',move_url,dict(action='move',folder_id=root,folder_ids=[other],
                    case_ids=[case],item_order=[case,child],anchor_kind='folder',relative_to=folder,insertion='before'))
                check([case,child,target])
                sort_url='/api/plans/a/testcases/resort' if plan else folder_url+'/'+root+'/resort'
                self.request('POST',sort_url,{'folder_id':root})
                self.assertEqual(read(),[])

    def request(self,method,url,data=None,status=200):
        response=self.client.open(url,method=method,json=data)
        self.assertEqual(response.status_code,status,response.get_json())
        return response.get_json()
    def repo_case(self,name,folder=None):
        source="TEST_CASE = {'schema_version':1,'test_method':[{'step_number':1,'step':'Check fixture','checkpoints':{'probe':{'expected':'OK'}}}],'name': %r}\ndef run(ctx): pass\n" % name
        return self.request('POST','/api/repository/testcases',{'source':source,'folder_id':folder},201)['id']
    def repo_ids(self,folder):
        return [r['id'] for r in self.request('GET','/api/repository/testcases') if r['folder_id']==folder]
    def plan_ids(self,folder=None):
        projects=self.request('GET','/api/projects')['projects']
        plan=next(p for project in projects for p in project['plans'] if p['id']=='a')
        return [c['id'] for c in plan['testcases'] if c['folder_id']==folder]
    def folder(self,name):
        return self.request('POST','/api/repository/folders',{'name':name},201)['id']
    def import_case(self,rid,**extra):
        return self.request('POST','/api/plans/a/import-cases',{'source_type':'repository','kind':'case','id':rid,**extra},201)['added'][0]['id']

    def test_mixed_selection_into_same_named_folder_merges_only_matching_branch(self):
        network=self.folder('Network')
        sibling=self.folder('Tools')
        ping=self.repo_case('Ping',network)
        trace=self.repo_case('Trace')
        self.request('POST','/api/repository/batch',dict(action='move',folder_id='repository-bmc-root',
            case_ids=[trace],relative_to=network,anchor_kind='folder',insertion='before'))
        target=self.request('POST','/api/plans/a/folders',dict(name='NETWORK'),201)['id']
        result=self.request('POST','/api/plans/a/import-cases',dict(kind='selection',source_type='repository',
            target_folder_id=target,folder_ids=[sibling,network],case_ids=[trace]),201)
        self.assertEqual((result['folders_merged'],result['folders_created']),(1,1))
        plan=next(p for project in self.request('GET','/api/projects')['projects'] for p in project['plans'] if p['id']=='a')
        children=[f for f in plan['folders'] if f['parent_id']==target]
        self.assertEqual([f['name'] for f in children],['Tools'])
        copies={c['repository_id']:c['id'] for c in result['added'] if c['folder_id']==target}
        self.assertEqual(plan['tree_order'][target],[copies[trace],copies[ping],'folder:'+children[0]['id']])

    def test_whole_source_preserves_root_and_nested_order_in_another_plan(self):
        suite=self.folder('Suite')
        self.request('POST','/api/repository/folders',dict(name='Empty',parent_id=suite),201)
        self.repo_case('Nested',suite)
        probe=self.repo_case('Probe')
        self.request('POST','/api/repository/batch',dict(action='move',folder_id='repository-bmc-root',
            case_ids=[probe],anchor_kind='folder',relative_to=suite,insertion='before'))
        for dest,source in [('b',dict(source_type='repository')),('a',dict(source_type='plan',source_plan_id='b'))]:
            result=self.request('POST',f'/api/plans/{dest}/import-cases',dict(kind='root',**source),201)
            self.assertEqual((result['direct_folders'],result['folders_created'],result['direct_cases'],len(result['added'])),(1,2,2,3))
            plan=next(p for project in self.request('GET','/api/projects')['projects'] for p in project['plans'] if p['id']==dest)
            folders={f['name']:f for f in plan['folders']}
            self.assertEqual(set(folders),{'Suite','Empty'})
            self.assertIsNone(folders['Suite']['parent_id'])
            self.assertEqual(folders['Empty']['parent_id'],folders['Suite']['id'])
            cases={c['tc_name']:c for c in plan['testcases']}
            self.assertEqual(cases['Nested']['folder_id'],folders['Suite']['id'])
            self.assertEqual(plan['tree_order'][''],[cases['Probe']['id'],'folder:'+folders['Suite']['id'],cases['Service entry']['id']])
            if dest=='b':
                with self.Session() as session:
                    session.add(TestCase(display_name='Retired',normalized_name='retired',plan_id=dest,
                                         script_kind='steps',script_path='legacy'))
                    session.commit()
        self.request('POST','/api/plans/a/import-cases',dict(kind='root',source_type='plan',source_plan_id='a'),400)

    def test_import_folder_beside_case_only_positions_new_top_level_items(self):
        probe=self.import_case(self.repo_case('Probe'))
        network=self.folder('Network')
        ping=self.repo_case('Ping',network)
        place=dict(relative_to=probe,anchor_kind='case')
        url='/api/plans/a/import-cases'
        result=self.request('POST',url,dict(source_type='repository',kind='folder',id=network,
                            insertion='after',**place),201)
        self.assertEqual((result['folders_created'],result['folders_merged']),(1,0))
        network_copy=result['added'][0]['folder_id']
        empty=self.request('POST','/api/plans/b/folders',{'name':'Empty'},201)['id']
        result=self.request('POST',url,dict(source_type='plan',source_plan_id='b',kind='selection',
                            folder_ids=[empty],insertion='before',**place),201)
        self.assertEqual((result['folders_created'],result['folders_merged'],result['added']),(1,0,[]))

        def check():
            projects=self.request('GET','/api/projects')['projects']
            plan=next(p for project in projects for p in project['plans'] if p['id']=='a')
            empty_copy=next(f['id'] for f in plan['folders'] if f['name']=='Empty')
            self.assertEqual(plan['tree_order'][''],['folder:'+empty_copy,probe,'folder:'+network_copy])
            return [c['tc_name'] for c in plan['testcases'] if c['folder_id']==network_copy]

        self.assertEqual(check(),['Ping'])
        self.repo_case('Trace',network)
        retry=dict(source_type='repository',kind='folder',id=network,insertion='before',**place)
        conflict=self.request('POST',url,retry,409)['conflicts'][0]['targets'][0]
        retry['decisions']={ping:dict(action='skip',target_id=conflict['id'],target_token=conflict['token'])}
        result=self.request('POST',url,retry,201)
        self.assertEqual((result['folders_created'],result['folders_merged']),(0,1))
        self.assertEqual((len(result['added']),len(result['skipped'])),(1,1))
        self.assertEqual(check(),['Ping','Trace'])

    def test_import_folder_beside_folder_and_merge_at_existing_position(self):
        url='/api/plans/a/import-cases'
        parent=self.request('POST','/api/plans/a/folders',{'name':'Group'},201)['id']
        anchor=self.request('POST','/api/plans/a/folders',{'name':'Suite','parent_id':parent},201)['id']
        network=self.folder('Network')
        other=self.request('POST','/api/plans/b/folders',{'name':'Other'},201)['id']
        placement=dict(target_folder_id=parent,anchor_kind='folder',relative_to=anchor)
        source=dict(source_type='repository',kind='folder',id=network)
        self.request('POST',url,dict(source,insertion='before',**placement),201)
        self.request('POST',url,dict(source_type='plan',source_plan_id='b',kind='selection',
                     folder_ids=[other],insertion='after',**placement),201)
        self.request('POST',url,dict(source,target_folder_id=anchor),201)
        self.repo_case('Ping',network)
        merged=self.request('POST',url,dict(source,insertion='after',**placement),201)
        projects=self.request('GET','/api/projects')['projects']
        plan=next(p for project in projects for p in project['plans'] if p['id']=='a')
        siblings={f['id']:f['name'] for f in plan['folders'] if f['parent_id']==parent}
        self.assertEqual([siblings[k.removeprefix('folder:')] for k in plan['tree_order'][parent]],
                         ['Network','Suite','Other'])
        self.assertEqual(siblings[merged['added'][0]['folder_id']],'Network')
        self.assertEqual([f['name'] for f in plan['folders'] if f['parent_id']==anchor],['Network'])

    def test_mixed_import_uses_source_order_for_new_siblings_on_both_edges(self):
        probe=self.repo_case('Probe')
        network=self.folder('Network')
        merged=self.folder('Existing')
        self.request('POST','/api/repository/batch',dict(action='move',folder_id='repository-bmc-root',
            case_ids=[probe],anchor_kind='folder',relative_to=network,insertion='before'))
        for dest,side in [('a','before'),('b','after')]:
            base='/api/plans/'+dest
            existing=self.request('POST',base+'/folders',{'name':'Existing'},201)['id']
            anchor=self.request('POST',base+'/folders',{'name':'Suite'},201)['id']
            source=dict(source_type='repository',case_ids=[probe],folder_ids=[merged,network])
            if dest=='b':
                source=dict(source_type='plan',source_plan_id='a',case_ids=[copied_probe],folder_ids=[copied_network])
            result=self.request('POST',base+'/import-cases',dict(source,kind='selection',
                anchor_kind='folder',relative_to=anchor,insertion=side),201)
            copied_probe=result['added'][0]['id']
            projects=self.request('GET','/api/projects')['projects']
            plan=next(p for pr in projects for p in pr['plans'] if p['id']==dest)
            copied_network=next(f['id'] for f in plan['folders'] if f['name']=='Network')
            block=[copied_probe,'folder:'+copied_network]
            suite=['folder:'+anchor]
            self.assertEqual(plan['tree_order'][''],['folder:'+existing]+(block+suite if side=='before' else suite+block))

    def test_case_only_import_uses_source_tree_order_on_both_edges(self):
        for dest,source_type,side in [('b','repository','before'),('a','plan','after')]:
            with self.subTest(source=source_type):
                prefix=source_type+' '
                first=self.repo_case(prefix+'Zulu',self.folder(prefix+'First'))
                second=self.repo_case(prefix+'Alpha',self.folder(prefix+'Second'))
                if source_type=='plan':
                    source_ids=[]
                    for name,rid in [('First',first),('Second',second)]:
                        folder=self.request('POST','/api/plans/b/folders',dict(name=name),201)['id']
                        copy=self.request('POST','/api/plans/b/import-cases',dict(source_type='repository',
                            kind='case',id=rid,target_folder_id=folder),201)
                        source_ids.append(copy['added'][0]['id'])
                    first,second=source_ids
                base='/api/plans/'+dest
                anchor=self.request('POST',base+'/folders',dict(name='Anchor'),201)['id']
                result=self.request('POST',base+'/import-cases',dict(source_type=source_type,source_plan_id='b',
                    kind='case',case_ids=[second,first],relative_to=anchor,anchor_kind='folder',insertion=side),201)
                self.assertEqual([r['tc_name'] for r in result['added']],[prefix+'Zulu',prefix+'Alpha'])
                block=[r['id'] for r in result['added']]
                plan=next(p for project in self.request('GET','/api/projects')['projects']
                          for p in project['plans'] if p['id']==dest)
                anchor_key='folder:'+anchor
                self.assertEqual(plan['tree_order'][''],block+[anchor_key] if side=='before' else [anchor_key]+block)

    def test_merging_two_source_branches_keeps_both_groups_in_tree_order(self):
        branches=[]
        for name,labels in [('West',['Zulu','Yankee']),('East',['Bravo','Alpha'])]:
            folder=self.request('POST','/api/repository/folders',dict(name='Network',parent_id=self.folder(name)),201)['id']
            branches.append(folder)
            first,second=[self.repo_case(label,folder) for label in labels]
            self.request('POST','/api/repository/batch',dict(action='move',folder_id=folder,case_ids=[first],
                relative_to=second,anchor_kind='case',insertion='before'))
        target=self.request('POST','/api/plans/a/folders',dict(name='Network'),201)['id']
        self.import_case(self.repo_case('Existing'),target_folder_id=target)
        self.request('POST','/api/plans/a/import-cases',dict(source_type='repository',kind='selection',
                     folder_ids=list(reversed(branches))),201)
        plan=next(p for project in self.request('GET','/api/projects')['projects'] for p in project['plans'] if p['id']=='a')
        self.assertEqual([c['tc_name'] for c in plan['testcases'] if c['folder_id']==target],
                         ['Existing','Zulu','Yankee','Bravo','Alpha'])

    def test_plan_folder_import_excludes_retired_cases_at_each_depth(self):
        parent=self.request('POST','/api/plans/b/folders',{'name':'Network'},201)['id']
        child=self.request('POST','/api/plans/b/folders',dict(name='Legacy',parent_id=parent),201)['id']
        self.request('POST','/api/plans/b/import-cases',dict(source_type='repository',kind='case',
            id=self.repo_case('Probe'),target_folder_id=parent),201)
        with self.Session() as session:
            for folder in (parent,child):
                session.add(TestCase(display_name='Old '+folder,normalized_name='old '+folder,plan_id='b',
                                     folder_id=folder,script_path='legacy',script_kind='steps'))
            session.commit()
        result=self.request('POST','/api/plans/a/import-cases',dict(source_type='plan',source_plan_id='b',
            kind='selection',folder_ids=[parent,child]),201)
        self.assertEqual(result['folders_created'],2)
        self.assertEqual([c['tc_name'] for c in result['added']],['Probe'])
        projects=self.request('GET','/api/projects')['projects']
        plans={p['id']:p for project in projects for p in project['plans']}
        copies={f['name']:f for f in plans['a']['folders']}
        self.assertEqual(copies['Legacy']['parent_id'],copies['Network']['id'])
        self.assertEqual([c['folder_id'] for c in plans['a']['testcases']],[copies['Network']['id']])
        self.assertEqual(len(plans['b']['testcases']),3)

    def test_center_import_appends_new_siblings_in_displayed_source_order(self):
        probe=self.repo_case('Probe')
        empty=self.folder('Empty')
        self.request('POST','/api/repository/batch',dict(action='move',folder_id='repository-bmc-root',
            case_ids=[probe],anchor_kind='folder',relative_to=empty,insertion='before'))
        source=dict(source_type='repository',case_ids=[probe],folder_ids=[empty])
        for dest in ('b','a'):
            base='/api/plans/'+dest
            target=self.request('POST',base+'/folders',{'name':'Target'},201)['id']
            existing=[]
            if dest=='a':
                folder=self.request('POST',base+'/folders',dict(name='Keep',parent_id=target),201)['id']
                case=self.import_case(self.repo_case('Keep first'),target_folder_id=target)
                self.request('POST',base+'/items/move',dict(folder_id=target,case_ids=[case],
                    anchor_kind='folder',relative_to=folder,insertion='before'))
                existing=[case,'folder:'+folder]
            result=self.request('POST',base+'/import-cases',dict(source,kind='selection',target_folder_id=target),201)
            copied_probe=result['added'][0]['id']
            projects=self.request('GET','/api/projects')['projects']
            plan=next(p for pr in projects for p in pr['plans'] if p['id']==dest)
            copied_empty=next(f['id'] for f in plan['folders'] if f['parent_id']==target and f['name']=='Empty')
            self.assertEqual(plan['tree_order'][target],existing+[copied_probe,'folder:'+copied_empty])
            source=dict(source_type='plan',source_plan_id=dest,case_ids=[copied_probe],folder_ids=[copied_empty])

    def test_imported_folder_keeps_mixed_order_at_each_depth_and_on_merge(self):
        suite=self.folder('Suite')
        network=self.request('POST','/api/repository/folders',{'name':'Network','parent_id':suite},201)['id']
        empty=self.request('POST','/api/repository/folders',{'name':'Empty','parent_id':network},201)['id']
        for parent,anchor,name in [(suite,network,'Probe'),(network,empty,'Ping')]:
            case=self.repo_case(name,parent)
            self.request('POST','/api/repository/batch',dict(action='move',folder_id=parent,
                case_ids=[case],anchor_kind='folder',relative_to=anchor,insertion='before'))

        def check(plan_id, expected):
            projects=self.request('GET','/api/projects')['projects']
            plan=next(p for project in projects for p in project['plans'] if p['id']==plan_id)
            ids={f['name']:f['id'] for f in plan['folders']}
            labels={'folder:'+f['id']:f['name'] for f in plan['folders']}
            labels.update({c['id']:c['tc_name'] for c in plan['testcases']})
            for parent,names in [('Suite',expected),('Network',['Ping','Empty'])]:
                self.assertEqual([labels[k] for k in plan['tree_order'][ids[parent]]],names)
            return ids['Suite']

        self.request('POST','/api/plans/b/import-cases',dict(source_type='repository',kind='folder',id=suite),201)
        source=check('b',['Probe','Network'])
        dest=self.request('POST','/api/plans/a/folders',{'name':'Suite'},201)['id']
        self.import_case(self.repo_case('Existing'),target_folder_id=dest)
        self.request('POST','/api/plans/a/import-cases',dict(source_type='plan',source_plan_id='b',
            kind='selection',folder_ids=[source]),201)
        self.assertEqual(check('a',['Existing','Probe','Network']),dest)

        # The older repository-only endpoint skips duplicates during a merge.
        self.request('POST','/api/plans/a/repository/folders/'+suite,{},201)
        check('a',['Existing','Probe','Network'])

    def test_natural_manual_cross_folder_resort_and_restart(self):
        f=self.folder('Numbered');g=self.folder('Destination')
        ten=self.repo_case('RF-01-10 Z',f);two=self.repo_case('RF-01-2 B',f);one=self.repo_case('RF-01-001 A',f)
        self.assertEqual(self.repo_ids(f),[one,two,ten])
        self.request('PUT',f'/api/repository/testcases/{ten}/folder',{'folder_id':f,'relative_to':one,'insertion':'before'})
        self.assertEqual(self.repo_ids(f),[ten,one,two])
        # A new client/session observes the persisted custom order.
        self.client=api.app.test_client();self.assertEqual(self.repo_ids(f),[ten,one,two])
        other=self.repo_case('RF-01-20',g)
        self.request('PUT',f'/api/repository/testcases/{one}/folder',{'folder_id':g,'relative_to':other,'insertion':'after'})
        self.assertEqual(self.repo_ids(f),[ten,two]);self.assertEqual(self.repo_ids(g),[other,one])
        self.request('POST',f'/api/repository/folders/{g}/resort',{})
        self.assertEqual(self.repo_ids(g),[one,other]);self.assertEqual(self.repo_ids(f),[ten,two])
        zero=self.repo_case('RF-01-0',g);self.assertEqual(self.repo_ids(g),[zero,one,other])
    def test_invalid_moves_atomic_and_batch_order(self):
        f=self.folder('Source');g=self.folder('Target')
        ids=[self.repo_case('TC-'+str(n),f) for n in [1,2,10]];foreign=self.repo_case('TC-3',g)
        for data in [{'folder_id':g,'relative_to':ids[1],'insertion':'before'}, {'folder_id':f,'relative_to':ids[0],'insertion':'after'}, {'folder_id':f,'relative_to':ids[1],'insertion':'bad'}]:
            self.request('PUT',f'/api/repository/testcases/{ids[0]}/folder',data,400)
            self.assertEqual(self.repo_ids(f),ids)
        self.request('POST','/api/repository/batch',{'action':'move','folder_id':g,'case_ids':ids[:2],'relative_to':foreign,'insertion':'after'})
        self.assertEqual(self.repo_ids(g),[foreign,*ids[:2]])
        with patch.object(self.Session.class_,'commit',side_effect=RuntimeError('rollback')):
            self.request('PUT',f'/api/repository/testcases/{ids[2]}/folder',{'folder_id':g,'relative_to':foreign,'insertion':'before'},500)
        self.assertEqual(self.repo_ids(f),[ids[2]])
    def test_plan_root_order_task_evidence_locks_and_import_anchor(self):
        r10=self.repo_case('TC-10');r2=self.repo_case('TC-2');r1=self.repo_case('TC-1')
        ten=self.import_case(r10);two=self.import_case(r2);one=self.import_case(r1)
        self.assertEqual(self.plan_ids(),[one,two,ten])
        with self.Session() as s:
            s.add(TaskTestCase(task_id='task1',testcase_id=two,status='Passed',log_text='keep evidence'));s.commit()
        self.request('POST','/api/plans/a/testcases/move',{'testcase_ids':[ten],'folder_id':None,'relative_to':one,'insertion':'before'})
        self.assertEqual(self.plan_ids(),[ten,one,two])
        with self.Session() as s:
            membership=s.query(TaskTestCase).one();self.assertEqual(membership.status,'Passed');self.assertEqual(membership.log_text,'keep evidence')
            s.get(Task,'task1').execution_active=True;s.commit()
        self.request('POST','/api/plans/a/testcases/resort',{'folder_id':None},409)
        self.assertEqual(self.plan_ids(),[ten,one,two])
        with self.Session() as s:s.get(Task,'task1').execution_active=False;s.commit()
        self.request('POST','/api/plans/a/testcases/resort',{'folder_id':None})
        self.assertEqual(self.plan_ids(),[one,two,ten])
        r20=self.repo_case('TC-20');twenty=self.import_case(r20,target_folder_id=None,relative_to=two,insertion='before')
        self.assertEqual(self.plan_ids(),[one,twenty,two,ten])
        self.request('POST','/api/plans/a/testcases/move',{'testcase_ids':[one],'folder_id':None,'relative_to':one,'insertion':'after'},400)
        self.assertEqual(self.plan_ids(),[one,twenty,two,ten])
    def test_plan_resort_sorts_only_the_selected_subtree_or_the_entire_plan(self):
        folders_url='/api/plans/a/folders'
        sort_url='/api/plans/a/testcases/resort'
        def folder(name,parent=None):
            return self.request('POST',folders_url,dict(name=name,parent_id=parent),201)['id']
        def child_names(parent):
            return [f['name'] for f in self.request('GET',folders_url) if f['parent_id']==parent]
        def reversed_cases(parent):
            ids=[self.import_case(self.repo_case(f'TC-{n}-{parent}'),target_folder_id=parent) for n in (2,10)]
            self.request('POST','/api/plans/a/testcases/reorder',dict(folder_id=parent,ids=ids[::-1]))
            return ids

        ten=folder('Group 10')
        two=folder('Group 2')
        nested=folder('Rack 10',ten)
        folder('Rack 2',ten)
        inside=reversed_cases(nested)
        outside=reversed_cases(two)
        root_cases=reversed_cases(None)
        self.request('POST',sort_url,dict(folder_id=ten))
        self.assertEqual(child_names(None),['Group 10','Group 2'])
        self.assertEqual(child_names(ten),['Rack 2','Rack 10'])
        self.assertEqual(self.plan_ids(nested),inside)
        self.assertEqual(self.plan_ids(two),outside[::-1])
        self.assertEqual(self.plan_ids(),root_cases[::-1])
        self.request('POST',sort_url,dict(folder_id=None))
        self.assertEqual(child_names(None),['Group 2','Group 10'])
        self.assertEqual(self.plan_ids(two),outside)
        self.assertEqual(self.plan_ids(),root_cases)

    def test_natural_numbers_versions_and_deleted_ids(self):
        with self.Session() as s:
            records=[dict(id=str(i),name=n,folder_id='x',modified_at=v) for i,(n,v) in enumerate([('RF-2-10','v1'),('RF-2-2','v2'),('RF-2-2','v1'),('RF-10-1','v1')])]
            self.assertEqual([r['id'] for r in co.arrange(s,'repository',records)],['2','1','0','3'])
            co.save(s,'repository','x',['deleted','3','0'])
            self.assertEqual([r['id'] for r in co.arrange(s,'repository',records)],['3','0','2','1'])

if __name__=='__main__':unittest.main()
